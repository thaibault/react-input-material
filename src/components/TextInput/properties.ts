// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
/** @module TextInput/properties */
'use strict'
/* !
    region header
    [Project page](https://tsickert.com/react-material-input)

    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {Mapping} from 'clientnode'

import type {TypeDefinition} from '../../type'

import type {
    CodeMirrorProperties as CodeEditorProperties,
    DataTransformation,
    DataTransformSpecification,
    DefaultProperties,
    ModelState,
    Properties,
    Props,
    TiptapProperties as RichTextEditorProperties,
    ValueState
} from './type'

import {copy, extend} from 'clientnode'

import {
    deriveMissingPropertiesFromState as deriveMissingBasePropertiesFromState,
    formatValue,
    getConsolidatedProperties as getBaseConsolidatedProperties,
    mapPropertiesIntoModel,
    parseValue
} from '../../helper'

import {determineValidationState, TIPTAP_DEFAULT_OPTIONS} from './helper'
// endregion
/**
 * Internal state values given properties fall back to.
 * @property editorIsActive - Whether an advanced editor is active.
 * @property hidden - Whether the value is hidden (like passwords).
 * @property showDeclaration - Whether the declaration is shown.
 * @property valueState - Current value, representation and model state.
 */
export interface StateFallbacks<Type = unknown> {
    editorIsActive: boolean
    hidden: boolean | undefined
    showDeclaration: boolean
    valueState: ValueState<Type, ModelState>
}
/**
 * Determines whether given properties control the value from the outside.
 * @param givenProps - Properties as given to the component.
 * @param givenProperties - Default extended given properties.
 * @returns Whether the value and whether the representation is controlled.
 */
export const determineControlState = <Type = unknown>(
    givenProps: Props<Type>, givenProperties: Props<Type>
): {controlled: boolean, representationControlled: boolean} => {
    const controlled: boolean =
        !givenProperties.enforceUncontrolled &&
        (
            givenProps.model?.value !== undefined ||
            givenProps.value !== undefined
        ) &&
        Boolean(givenProps.onChange || givenProps.onChangeValue)

    return {
        controlled,
        representationControlled:
            controlled && givenProps.representation !== undefined
    }
}
/**
 * Determines the data transformation to use by extending the base
 * transformation for the current type with a given specific one.
 * @param givenProperties - Default extended given properties.
 * @param baseTransformer - Component wide data transformation.
 * @returns The type and the transformation to use.
 */
export const determineTransformer = <Type = unknown>(
    givenProperties: Props<Type>, baseTransformer: DataTransformation
): {transformer: DataTransformation, type: TypeDefinition} => {
    const type: TypeDefinition =
        givenProperties.type as keyof DataTransformation | null ||
        givenProperties.model?.type ||
        'string'

    return {
        transformer: givenProperties.transformer ?
            {
                ...baseTransformer,
                [type as string]: extend<DataTransformSpecification<Type>>(
                    true,
                    copy(
                        baseTransformer[
                            type as keyof DataTransformation
                        ] as DataTransformSpecification<Type> | null
                    ) ||
                    {},
                    givenProperties.transformer
                )
            } :
            baseTransformer,
        type
    }
}
/**
 * Fills missing given properties from the current internal state.
 * @param givenProperties - Properties to complete (modified in place).
 * @param state - Internal state to take missing values from.
 * @param representationControlled - Whether the representation is controlled
 * from the outside.
 */
export const deriveMissingPropertiesFromState = <Type = unknown>(
    givenProperties: Props<Type>,
    state: StateFallbacks<Type>,
    representationControlled: boolean
): void => {
    const {editorIsActive, hidden, showDeclaration, valueState} = state

    if (givenProperties.editorIsActive === undefined)
        givenProperties.editorIsActive = editorIsActive

    if (givenProperties.hidden === undefined)
        givenProperties.hidden = hidden

    /*
        NOTE: This logic is important to re-determine representation when a
        new value is provided via properties.
    */
    if (givenProperties.representation === undefined)
        givenProperties.representation = valueState.representation

    if (givenProperties.showDeclaration === undefined)
        givenProperties.showDeclaration = showDeclaration

    deriveMissingBasePropertiesFromState<Props<Type>, ValueState<Type>>(
        givenProperties, valueState
    )

    if (givenProperties.value === undefined) {
        if (
            givenProperties.representation === undefined &&
            givenProperties.model?.value === undefined
        )
            givenProperties.representation = valueState.representation
    } else if (
        !representationControlled &&
        givenProperties.value !== valueState.value
    )
        /*
            NOTE: Set representation to "undefined" to trigger to derive
            current representation from current value.
        */
        givenProperties.representation = undefined
}
/**
 * Synchronizes property, state and model configuration:
 * Properties overwrites default properties which overwrites default model
 * properties.
 * @param properties - Properties to merge.
 * @param defaultProperties - Component default properties.
 * @param transformer - Data transformation to parse values with.
 * @param controlled - Whether the value is controlled from the outside.
 * @returns Default properties.
 */
export const mapPropertiesAndValidationStateIntoModel = <Type = unknown>(
    properties: Props<Type>,
    defaultProperties: DefaultProperties<Type>,
    transformer: DataTransformation,
    controlled: boolean
): DefaultProperties<Type> => {
    const result: DefaultProperties<Type> =
        mapPropertiesIntoModel<Props<Type>, DefaultProperties<Type>>(
            properties, defaultProperties.model
        )

    result.model.value = parseValue<Type>(
        result,
        result.model.value,
        transformer,
        !controlled && properties.model?.trim
    )

    determineValidationState<Type>(result, result.model.state as ModelState)

    return result
}
/**
 * Calculate external properties (a set of all configurable properties).
 * @param properties - Properties to merge.
 * @param defaultProperties - Component default properties.
 * @param transformer - Data transformation to parse and format values with.
 * @param controlled - Whether the value is controlled from the outside.
 * @returns External properties object.
 */
export const getConsolidatedProperties = <Type = unknown>(
    properties: Props<Type>,
    defaultProperties: DefaultProperties<Type>,
    transformer: DataTransformation,
    controlled: boolean
): Properties<Type> => {
    const result: Properties<Type> =
        getBaseConsolidatedProperties<Props<Type>, Properties<Type>>(
            mapPropertiesAndValidationStateIntoModel<Type>(
                properties, defaultProperties, transformer, controlled
            )
        )

    if (['plain', 'text'].includes(result.editor))
        result.selectableEditor = false

    // NOTE: If only an editor is specified it should be displayed.
    if (!(result.selectableEditor || result.editor === 'plain'))
        result.editorIsActive = true

    if (typeof result.representation !== 'string')
        result.representation = formatValue<Type>(
            result,
            result.value as null | Type,
            transformer,
            /*
                NOTE: Handle two cases:

                1. Representation has to be determined initially
                   (-> usually no focus).
                2. Representation was set from the outside
                   (-> usually no focus).
            */
            !result.focused
        )

    return result
}
/**
 * Determines whether an advanced (code or rich text) editor should be
 * rendered.
 * @param properties - Consolidated properties.
 * @returns Whether an advanced editor and whether a code editor is used.
 */
export const determineEditor = <Type = unknown>(
    properties: Properties<Type>
): {isAdvancedEditor: boolean, isCodeEditor: boolean} => {
    const isAdvancedEditor: boolean = (
        !properties.selection &&
        properties.type === 'string' &&
        properties.editorIsActive &&
        (
            properties.editor === 'code' ||
            properties.editor.startsWith('code(') &&
            properties.editor.endsWith(')') ||
            properties.editor === 'richtext' ||
            properties.editor.startsWith('richtext(') &&
            properties.editor.endsWith(')')
        )
    )

    return {
        isAdvancedEditor,
        isCodeEditor: isAdvancedEditor && properties.editor.startsWith('code')
    }
}
/**
 * Determines type specific input constraints (like step sizes, ranges or
 * lengths).
 * @param properties - Consolidated properties.
 * @param transformer - Data transformation to format range limits with.
 * @returns Constraints to pass to the input component.
 */
export const determineTypeConstraints = <Type = unknown>(
    properties: Properties<Type>, transformer: DataTransformation
): Mapping<unknown> => {
    const typeTextConstraints: Mapping<unknown> = {}
    if (properties.type === 'number') {
        typeTextConstraints.step = properties.step

        if (properties.maximum !== Infinity)
            typeTextConstraints.max = properties.maximum
        if (properties.minimum !== -Infinity)
            typeTextConstraints.min = properties.minimum
    } else if (properties.type === 'string') {
        if (
            properties.maximumLength >= 0 &&
            properties.maximumLength !== Infinity
        )
            typeTextConstraints.maximumLength = properties.maximumLength
        if (properties.minimumLength > 0)
            typeTextConstraints.minimumLength = properties.minimumLength

        if (properties.editor !== 'plain')
            typeTextConstraints.rows = properties.rows
    } else if ([
        'date', 'date-local',
        'datetime', 'datetime-local',
        'time', 'time-local'
    ].includes(properties.type as string)) {
        typeTextConstraints.step = properties.step

        if (properties.maximum !== Infinity)
            typeTextConstraints.max = formatValue<Type>(
                properties, properties.maximum as unknown as Type, transformer
            )
        if (properties.minimum !== -Infinity)
            typeTextConstraints.min = formatValue<Type>(
                properties, properties.minimum as unknown as Type, transformer
            )
    }

    return typeTextConstraints
}
/**
 * Determines advanced editor configurations derived from the configured
 * editor.
 * @param properties - Consolidated properties.
 * @param isAdvancedEditor - Whether an advanced editor is rendered.
 * @returns Editor properties to pass to the advanced editor.
 */
export const determineEditorProperties = <Type = unknown>(
    properties: Properties<Type>, isAdvancedEditor: boolean
): CodeEditorProperties | RichTextEditorProperties => {
    const editorProperties = {} as
        CodeEditorProperties | RichTextEditorProperties
    if (isAdvancedEditor)
        if (properties.editor.startsWith('code')) {
            if (
                properties.editor.startsWith('code(') &&
                properties.editor.endsWith(')')
            ) {
                const modeName = properties.editor.substring(
                    'code('.length, properties.editor.length - 1
                )
                if (modeName)
                    /*
                        NOTE: The code editor determines its language support
                        to load it only when needed.
                    */
                    editorProperties.editor = {modeName}
            }
        } else
            // NOTE: Rich text editor options only apply to the rich text one.
            editorProperties.editor = TIPTAP_DEFAULT_OPTIONS

    return editorProperties
}
